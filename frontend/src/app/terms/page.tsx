import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function TermsPage() {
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
        <h1 className="heading-3 text-white">Terms of service</h1>
        <p className="body-3 text-[#9B9B9B]">
          By using Deskflow, you agree to configure valid business contact
          information and comply with applicable messaging consent rules when
          sending automated SMS or email follow ups through n8n.
        </p>
        <p className="body-6 text-[#9B9B9B]">
          Free trial workspaces can be cancelled anytime without penalty.
        </p>
      </Card>
    </main>
  );
}
