"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell, { PageHeader } from "@/components/AppShell";
import Penny from "@/components/Penny";
import { Button, Card, Sheet } from "@/components/ui";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { importCsv } from "@/lib/importCsv";

export default function Me() {
  const { profile, setProfile, reset, importSpends, demo, spends } = useStore();
  const toast = useUI((s) => s.toast);
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [budget, setBudget] = useState(profile.budget);
  const [upi, setUpi] = useState(profile.upiId);
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onCsv = async (f?: File) => {
    if (!f) return;
    const { spends: s, skipped, format } = importCsv(await f.text());
    if (!s.length) return toast(`couldn't import that file (${format}) 😵‍💫`, "nervous");
    importSpends(s);
    toast(`imported ${s.length} spends from your ${format}${skipped ? ` (skipped ${skipped})` : ""} ✨`, "party");
  };

  const dirty = name !== profile.name || budget !== profile.budget || upi !== profile.upiId;

  return (
    <AppShell>
      <PageHeader title="you ⚙️" sub="settings" />
      <div className="space-y-5 px-4">
        <Card className="space-y-4 p-4">
          <label className="block">
            <span className="label opacity-60">name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="brut-sm mt-1 h-12 w-full bg-paper px-3 font-bold outline-none" />
          </label>
          <label className="block">
            <span className="label opacity-60">monthly budget (₹)</span>
            <input inputMode="numeric" value={budget ? budget.toLocaleString("en-IN") : ""} onChange={(e) => setBudget(Number(e.target.value.replace(/\D/g, "")) || 0)} className="brut-sm mt-1 h-12 w-full bg-paper px-3 font-bold outline-none" />
          </label>
          <label className="block">
            <span className="label opacity-60">your UPI ID (for split requests)</span>
            <input value={upi} onChange={(e) => setUpi(e.target.value.trim())} placeholder="yourname@okaxis" className="brut-sm mt-1 h-12 w-full bg-paper px-3 font-bold outline-none placeholder:text-ink/30" />
          </label>
          <Button
            tone="lime"
            className="w-full"
            disabled={!dirty || budget < 500}
            onClick={() => {
              setProfile({ name: name.trim(), budget, upiId: upi });
              toast("saved ✨", "happy");
            }}
          >
            save changes
          </Button>
        </Card>

        <Card className="p-4">
          <div className="text-lg font-extrabold">import spends</div>
          <p className="mt-1 text-sm font-semibold opacity-70">CSV from your bank / UPI app (needs a date + amount column), or the Kaggle UPI Transactions 2024 file. stays on your phone.</p>
          <Button tone="paper" className="mt-3 w-full" onClick={() => fileRef.current?.click()}>
            📄 choose CSV
          </Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onCsv(e.target.files?.[0])} />
          <div className="mt-2 text-xs font-semibold opacity-50">{spends.length} spends stored on this device</div>
        </Card>

        <Card className="p-4">
          <div className="text-lg font-extrabold">where the demo data comes from</div>
          <ul className="mt-2 space-y-2 text-sm font-semibold opacity-80">
            <li>
              💳 Spends: real rows from{" "}
              <a className="underline decoration-2" href="https://www.kaggle.com/datasets/skullagos5246/upi-transactions-2024-dataset" target="_blank" rel="noreferrer">
                UPI Transactions 2024 (Kaggle)
              </a>
              , filtered to 18–25 year olds. Amounts, times and categories are real; merchant names are added for fun.
            </li>
            <li>🧾 Receipt reader: tested on a labelled set of 195 restaurant receipts plus Indian GST bill samples.</li>
            <li>🏁 Quests and the brunch split are made up for the demo.</li>
          </ul>
          {demo && <div className="mt-3 inline-block rounded-md border-2 border-ink bg-butter px-2 py-0.5 text-xs font-black uppercase">demo mode: “today” is pinned to 8 dec 2026</div>}
        </Card>

        <Button tone="paper" className="w-full" onClick={() => setConfirm(true)}>
          🧹 reset everything
        </Button>
        <div className="pb-4 text-center text-xs font-semibold opacity-40">penny v1 · all data stays in this browser</div>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)}>
        <div className="flex flex-col items-center text-center">
          <Penny mood="shook" size={120} />
          <div className="display mt-2 text-2xl">wipe everything?</div>
          <p className="mt-1 font-semibold opacity-70">spends, splits and quests on this device. no undo.</p>
          <div className="mt-5 grid w-full grid-cols-2 gap-3">
            <Button tone="paper" onClick={() => setConfirm(false)}>
              nvm
            </Button>
            <Button
              tone="ink"
              onClick={() => {
                reset();
                router.push("/");
              }}
            >
              yes, wipe
            </Button>
          </div>
        </div>
      </Sheet>
    </AppShell>
  );
}
