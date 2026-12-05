"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

// 建立者看到「刪除小組」的效果，其他成員則是退出小組
export function DeleteGroupButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const { data: group, error: readError } = await supabase.from("groups").select("owner_id").eq("id", groupId).single();
      if (readError || !auth.user) { window.alert(`讀取小組失敗：${readError?.message ?? "請重新登入"}`); return; }
      const message = group.owner_id === auth.user.id
        ? `確定要刪除「${groupName}」嗎？\n小組行程和成員名單會一起刪除，所有成員都看不到，而且無法復原。`
        : `確定要退出「${groupName}」嗎？\n之後需要邀請連結才能重新加入。`;
      if (!window.confirm(message)) return;
      const { error } = await supabase.rpc("app_remove_group", { target_group: groupId });
      if (error) { window.alert(`操作失敗：${error.message}`); return; }
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="button secondary" disabled={busy} onClick={handleClick}>
      {busy ? "處理中..." : "刪除／退出小組"}
    </button>
  );
}