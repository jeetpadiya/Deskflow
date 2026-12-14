import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen w-full max-w-[760px] flex-col gap-8 px-4 py-16 text-white"
    >
      <div>
        <Button asChild variant="secondary" size="sm">
          <Link href="/">
            <ArrowLeft size={16} weight="bold" />
            <span>Back to Deskflow</span>
          </Link>
        </Button>
      </div>

      <Card className="flex flex-col gap-4 p-8">
        <h1 className="heading-3 text-white">Privacy policy</h1>
        <p className="body-3 text-[#9B9B9B]">
          Deskflow stores business profiles, service catalogs, appointment
          bookings, and lead records solely to operate your scheduling workspace
          and trigger your configured n8n webhooks.
        </p>
        <p className="body-6 text-[#9B9B9B]">
          We do not sell customer contact details to third parties. You can
          export or delete your workspace records at any time.
        </p>
      </Card>
    </main>
  );
}
