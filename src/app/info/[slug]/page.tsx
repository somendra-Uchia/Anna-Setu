import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Card } from "@/components/ui";

const PAGES: Record<string, { title: string; subtitle: string; sections: { heading: string; body: string }[] }> = {
  about: {
    title: "About AnnaSetu",
    subtitle: "A trustworthy bridge between surplus unserved food and verified community organisations in India.",
    sections: [
      {
        heading: "Our Mission",
        body: "Wedding halls, banquet venues, caterers, and restaurants regularly prepare extra food to serve guests graciously. AnnaSetu provides reliable coordination software so safe, unserved surplus reaches verified NGOs, shelters, and community kitchens with dignity and full traceability.",
      },
      {
        heading: "Donation-First Philosophy",
        body: "Phase 1 focuses exclusively on free, verified food donation (Channel A). Every transfer prioritises food safety over volume metrics. Future commercial discounted-food modules (Channel B) are separated for independent legal and regulatory review.",
      },
    ],
  },
  "how-it-works": {
    title: "How AnnaSetu Works",
    subtitle: "Four structured, auditable stages from kitchen preparation to verified NGO receipt.",
    sections: [
      {
        heading: "1. Verified Onboarding",
        body: "Suppliers, NGOs, and volunteers authenticate via mobile OTP and submit verification details (such as FSSAI license for suppliers or DARPAN/12A registration for NGOs). Administrators review and approve accounts before operational access is enabled.",
      },
      {
        heading: "2. Listing & Safety Engine",
        body: "Suppliers list immediate surplus or pre-event bookings with multiple dishes, portion counts, photos, packaging condition, and temperature readings. The server evaluates every batch against configurable safety rules and assigns an operational Safe-Till deadline.",
      },
      {
        heading: "3. Discovery & Locked Allocation",
        body: "Verified NGOs browse eligible batches via list or OpenStreetMap view, checking capacity and dietary compatibility. Claims use PostgreSQL row-level transactions so a batch can never be over-allocated, even under simultaneous requests.",
      },
      {
        heading: "4. Volunteer Pickup, Delivery & Confirmation",
        body: "Volunteers follow a strict state workflow, recording pickup temperature and photo evidence, then delivery photo and receiver name. Only when the NGO confirms receipt is a verified impact record created.",
      },
    ],
  },
  "food-safety": {
    title: "Food Safety & Eligibility Standards",
    subtitle: "Operational reliability and recipient health always supersede completing a transfer.",
    sections: [
      {
        heading: "Strict Unserved-Food Rule",
        body: "Only unserved surplus food kept in clean, covered, food-grade containers is eligible. Returned plates, half-eaten items, and food exposed to individual consumer handling are automatically rejected.",
      },
      {
        heading: "Category-Specific Operational Windows",
        body: "Rather than applying a single arbitrary two-hour timer, AnnaSetu enforces administrator-configured rules mapped by food category and storage type (e.g., hot-holding ≥ 60°C, chilled 0–5°C, ambient sealed dry goods). Batches automatically expire on the server when their window ends.",
      },
      {
        heading: "Important Disclaimer",
        body: "A countdown timer on AnnaSetu is an operational coordination deadline and does NOT independently guarantee or certify food safety. Suppliers, volunteers, and receiving NGOs must always inspect food for temperature, packaging integrity, odour, and appearance before serving.",
      },
    ],
  },
  privacy: {
    title: "Privacy & Data Protection",
    subtitle: "Minimum necessary data collection, strict role-based access, and zero public PII leakage.",
    sections: [
      {
        heading: "What We Protect",
        body: "NGO registration documents, supplier licenses, volunteer phone numbers, private street addresses, and beneficiary details are never exposed on public endpoints. Public batch traceability pages display only non-personal organisation names, cities, safety check results, and timestamps.",
      },
      {
        heading: "Session & Storage Security",
        body: "Sessions use cryptographically random tokens stored as SHA-256 HMAC hashes in PostgreSQL and delivered via HttpOnly cookies. Private verification uploads require authenticated owner or administrator access.",
      },
      {
        heading: "Retention & Deletion",
        body: "Operational audit logs and food-safety records are retained for traceability and regulatory compliance. Account holders may request profile deletion or export by contacting support.",
      },
    ],
  },
  terms: {
    title: "Terms of Use",
    subtitle: "Clear responsibilities for suppliers, NGOs, and volunteers participating on AnnaSetu.",
    sections: [
      {
        heading: "Supplier Responsibility",
        body: "Suppliers agree to list only safe, unserved surplus food, provide accurate preparation times and temperature readings, and comply with applicable FSSAI hygiene standards.",
      },
      {
        heading: "NGO & Volunteer Responsibility",
        body: "Volunteers must transport food cleanly and halt pickup if packaging or temperature fails safety requirements. Receiving NGOs must inspect deliveries prior to distribution and confirm accurate received quantities.",
      },
      {
        heading: "Demonstration Environment",
        body: "In local development and preview builds, OTP delivery and seeded records labelled [DEMO] are for functional evaluation only and do not represent real-world food transfers.",
      },
    ],
  },
  help: {
    title: "Help & Quick Guide",
    subtitle: "Answers to common questions for donors, NGOs, and volunteer riders.",
    sections: [
      {
        heading: "Why can't I create a listing or claim food yet?",
        body: "New supplier and NGO accounts remain in 'Pending Verification' until an administrator reviews your organisation details and uploaded documents. Visit your Organisation Profile to check status or upload documents.",
      },
      {
        heading: "How do I switch between English and Hindi?",
        body: "Use the language toggle button (हिन्दी / EN) in the top header of any page. Your preference is saved to your account when signed in.",
      },
      {
        heading: "What if a batch looks unsafe at pickup?",
        body: "Do not collect or distribute it. Volunteers can uncheck packaging/spoilage or record the out-of-range temperature; the system immediately halts the pickup and logs a safety rejection. You can also submit an Incident Report.",
      },
    ],
  },
  contact: {
    title: "Contact AnnaSetu",
    subtitle: "Reach the operations and food-safety coordination desk.",
    sections: [
      {
        heading: "Operations Desk (Phase 1 Pilot)",
        body: "Email: support@annasetu.example.org · Safety Escalations: safety@annasetu.example.org · Pilot City: Bengaluru, Karnataka, India (IST 08:00–22:30).",
      },
      {
        heading: "Reporting an Urgent Food Safety Issue",
        body: "Signed-in users should use the 'Report Issue' action inside their dashboard so the incident is linked directly to the exact batch code and routed immediately to administrators.",
      },
    ],
  },
};

export default async function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = PAGES[slug];
  if (!page) notFound();

  return (
    <div className="min-h-screen bg-[#F6F4EC]">
      <header className="bg-white border-b border-[#DCE4DD]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <Link href="/" className="text-sm font-medium text-[#216A4A] hover:underline inline-flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="text-3xl sm:text-4xl font-heading font-bold text-[#173F32]">{page.title}</h1>
        <p className="mt-2 text-base text-[#5D6B63]">{page.subtitle}</p>
        <div className="mt-8 space-y-4">
          {page.sections.map((s) => (
            <Card key={s.heading} className="p-6">
              <h2 className="text-lg font-heading font-semibold text-[#173F32]">{s.heading}</h2>
              <p className="mt-2 text-sm text-[#17231D] leading-relaxed">{s.body}</p>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
