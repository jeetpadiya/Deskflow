import Link from "next/link";
import { ArrowLeft, CalendarCheck } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-16 text-white"
    >
      <Card className="flex max-w-md flex-col items-start gap-6 p-8">
        <div className="flex items-center gap-2 text-white">
          <CalendarCheck size={20} weight="bold" />
          <span className="title-4">Deskflow</span>
        </div>

        <div className="flex flex-col gap-2">
          <span className="caption-3 font-mono text-[#9B9B9B]">404</span>
          <h1 className="heading-4 text-white">Page not found</h1>
          <p className="body-6 text-[#9B9B9B]">
            The page you requested does not exist or moved to a new address.
          </p>
        </div>

        <Button asChild size="md">
          <Link href="/">
            <ArrowLeft size={16} weight="bold" />
            <span>Back to Deskflow</span>
          </Link>
        </Button>
      </Card>
    </main>
  );
}
