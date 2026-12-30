'use client';

import { GroupSelector } from '@/composites/GroupSelector';
import { useGroupCtx } from '@/context/GroupProvider';
import { createWidgetScript } from '@/services/widgetServices';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

const INSTALL_STEPS = [
  '在 App Store 安裝 Scriptable。',
  '選擇要顯示的帳本，產生並複製腳本。',
  '打開 Scriptable，按右上角「＋」，貼上腳本並命名為「消費追蹤」。',
  '回到主畫面，長按空白處加入 Scriptable 小工具，建議選中尺寸。',
  '長按小工具 ›「編輯小工具」，Script 選擇「消費追蹤」。',
];

export const WidgetSetup = () => {
  const { currentGroup } = useGroupCtx();
  const [generated, setGenerated] = useState<{
    groupId: number;
    script: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const groupId = currentGroup?.account_id
    ? Number(currentGroup.account_id)
    : undefined;
  // A script belongs to one ledger — drop it once another one is selected.
  const script = generated?.groupId === groupId ? generated?.script : undefined;

  const handleGenerate = async () => {
    if (!groupId) return;
    setLoading(true);
    const res = await createWidgetScript(groupId);
    setLoading(false);
    if (res.status && res.data) {
      setGenerated({ groupId, script: res.data });
    } else {
      toast.error(res.message);
    }
  };

  // Separate from generating: iOS Safari only allows clipboard writes directly
  // inside a tap, not after awaiting a request.
  const handleCopy = async () => {
    if (!script) return;
    try {
      await navigator.clipboard.writeText(script);
      toast.success('已複製，請到 Scriptable 貼上');
    } catch {
      toast.error('無法自動複製，請長按下方腳本手動複製');
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-5 px-4 py-6">
      <div>
        <Link href="/setting" className="text-primary-500 text-sm">
          ‹ 設定
        </Link>
        <h1
          className="mt-2 text-xl font-bold text-gray-100"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          iPhone 小工具
        </h1>
        <p className="mt-1 text-sm text-gray-400">
          透過 Scriptable 在主畫面查看本月花費，並快速記帳或查看記錄。
        </p>
      </div>

      <ol className="space-y-3 rounded-2xl border border-black/[0.06] bg-gray-950 p-4">
        {INSTALL_STEPS.map((step, index) => (
          <li key={step} className="flex gap-3 text-sm text-gray-200">
            <span className="text-primary-500 w-4 shrink-0 font-semibold">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <div className="space-y-3">
        <GroupSelector variant="pill" className="w-full" />
        <button
          type="button"
          onClick={script ? handleCopy : handleGenerate}
          disabled={loading || !groupId}
          className="bg-primary-500 min-h-11 w-full rounded-full px-5 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? '產生中…' : script ? '複製腳本' : '產生腳本'}
        </button>
        {script && (
          <textarea
            readOnly
            value={script}
            aria-label="Scriptable 腳本"
            className="h-40 w-full rounded-xl border border-black/[0.08] bg-gray-950 p-3 font-mono text-xs text-gray-300"
          />
        )}
      </div>

      <ul className="list-disc space-y-1 pl-5 text-xs text-gray-400">
        <li>
          腳本可查看此帳本的摘要並新增記錄，請勿分享給他人。授權一年後到期。
        </li>
        <li>「快速記帳」會在 Scriptable 直接跳出輸入視窗，不需開啟網頁。</li>
        <li>「查看記錄」會以 Safari 開啟，第一次使用請先在 Safari 登入。</li>
        <li>更新頻率由 iOS 決定，通常約 15 分鐘以上更新一次。</li>
        <li>小尺寸只支援一個點擊動作，點擊後會直接開始記帳。</li>
      </ul>
    </div>
  );
};
