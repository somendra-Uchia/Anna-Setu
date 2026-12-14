"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, QrCode, Search } from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Button, Card, Input } from "@/components/ui";

export default function TraceLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/trace/${encodeURIComponent(code.trim().toUpperCase())}`);
  };

  return (
    <div className="min-h-screen bg-[#F6F4EC]">
      <header className="bg-white border-b border-[#DCE4DD]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <Link href="/" className="text-sm font-medium text-[#216A4A] hover:underline inline-flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Home
          </Link>
        </div>
      </header>
      <main className="max-w-xl mx-auto px-4 py-16">
        <Card className="p-7">
          <div className="w-12 h-12 rounded-xl bg-[#E3F1E7] text-[#173F32] flex items-center justify-center mb-4">
            <QrCode className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-heading font-bold text-[#173F32]">
            Batch Traceability Lookup
          </h1>
          <p className="mt-1.5 text-sm text-[#5D6B63]">
            Enter a batch reference code to inspect its public-safe rescue chain, safety checks, and verified delivery status. Personal contact details are never displayed.
          </p>
          <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
            <Input
              placeholder="e.g. BTH-BLR-DEMO-00"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="font-mono uppercase"
              aria-label="Batch code"
            />
            <Button type="submit">
              <Search className="w-4 h-4" /> Trace
            </Button>
          </form>
          <div className="mt-5 pt-4 border-t border-[#DCE4DD] text-xs text-[#5D6B63]">
            <p className="font-medium text-[#173F32] mb-2">Sample demo batch codes:</p>
            <div className="flex flex-wrap gap-2">
              {["BTH-BLR-DEMO-00", "BTH-BLR-DEMO-01", "BTH-BLR-DEMO-RJ"].map((c) => (
                <Link
                  key={c}
                  href={`/trace/${c}`}
                  className="font-mono px-2.5 py-1 rounded-md bg-[#F6F4EC] border border-[#DCE4DD] hover:bg-[#E3F1E7] text-[#173F32]"
                >
                  {c}
                </Link>
              ))}
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
}
