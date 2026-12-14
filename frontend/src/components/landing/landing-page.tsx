"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  Clock,
  GitBranch,
  Lightning,
  ShieldCheck,
} from "@phosphor-icons/react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { HeroBookingPreview } from "@/components/landing/hero-booking-preview";
import {
  BENEFITS,
  FAQ_ITEMS,
  HERO_COPY,
  HOW_IT_WORKS,
  PROOF_CARDS,
  TAGLINE_LINES,
} from "@/components/landing/landing-content";
import { Navbar } from "@/components/landing/navbar";
import { ScrollReveal, TaglineReveal } from "@/components/landing/reveal";
import { TrialDialog } from "@/components/landing/trial-dialog";
import { apiFetch } from "@/lib/api";

const BENEFIT_ICONS = [CalendarCheck, Clock, Lightning, GitBranch];

export function LandingPage() {
  const [trialOpen, setTrialOpen] = React.useState(false);
  const [signedIn, setSignedIn] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    apiFetch("/api/auth/profile")
      .then(() => {
        if (active) setSignedIn(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <Navbar onStartTrial={() => setTrialOpen(true)} signedIn={signedIn} />

      <main id="main-content" className="flex flex-col">
        {/* 1. Above the fold Hero */}
        <section className="mx-auto flex w-full max-w-[1120px] flex-col gap-10 px-4 pt-32 pb-16">
          <div className="flex flex-col items-start gap-6">
            <Badge>
              <Lightning size={14} weight="bold" />
              <span>Appointment booking and n8n lead automation</span>
            </Badge>

            <h1 className="heading-1 hero-heading-gradient max-w-[680px]">
              {HERO_COPY.headlineLines.map((line, index) => (
                <span key={index} className="block">
                  {line}
                </span>
              ))}
            </h1>

            <p className="body-3 max-w-[680px] text-[#9B9B9B]">
              {HERO_COPY.subheadline}
            </p>

            <div className="flex flex-wrap items-center gap-4">
              {signedIn ? (
                <Button asChild size="md">
                  <Link href="/dashboard">
                    <span>Go to dashboard</span>
                    <ArrowRight size={16} weight="bold" />
                  </Link>
                </Button>
              ) : (
                <Button size="md" onClick={() => setTrialOpen(true)}>
                  <span>{HERO_COPY.ctaLabel}</span>
                  <ArrowRight size={16} weight="bold" />
                </Button>
              )}
              <span className="caption-2 text-[#9B9B9B]">
                {HERO_COPY.proofLine}
              </span>
            </div>
          </div>

          <HeroBookingPreview />
        </section>

        {/* 2. Problem to Solution */}
        <ScrollReveal>
          <section className="mx-auto w-full max-w-[1120px] px-4 py-16">
            <div className="grid gap-6 md:grid-cols-2">
              <Card className="p-6">
                <CardHeader className="p-0 pb-4">
                  <span className="caption-3 text-[#9B9B9B]">Without Deskflow</span>
                  <h2 className="heading-5 text-white">
                    Slow replies send local customers elsewhere
                  </h2>
                </CardHeader>
                <CardContent className="p-0">
                  <p className="body-6 text-[#9B9B9B]">
                    Leads sit in email threads while staff are with clients. By
                    the time someone calls back, the customer has already booked
                    with another business nearby.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-[#131209] p-6">
                <CardHeader className="p-0 pb-4">
                  <span className="caption-3 text-white">With Deskflow</span>
                  <h2 className="heading-5 text-white">
                    Instant booking and automated follow up
                  </h2>
                </CardHeader>
                <CardContent className="p-0">
                  <p className="body-6 text-[#9B9B9B]">
                    Customers pick an open time slot directly on your page while
                    n8n sends confirmations, reminders, and review requests in
                    the background.
                  </p>
                </CardContent>
              </Card>
            </div>
          </section>
        </ScrollReveal>

        {/* 3. Benefits */}
        <ScrollReveal>
          <section
            id="benefits"
            className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-16"
          >
            <div className="flex max-w-[680px] flex-col gap-3">
              <span className="caption-3 text-[#9B9B9B]">Benefits</span>
              <h2 className="heading-3 text-white">
                Built for local teams that live on their calendar
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {BENEFITS.map((benefit, index) => {
                const Icon = BENEFIT_ICONS[index % BENEFIT_ICONS.length];
                return (
                  <Card key={benefit.title} className="p-6">
                    <div className="flex flex-col gap-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-white">
                        <Icon size={20} weight="bold" />
                      </div>
                      <div className="flex flex-col gap-2">
                        <h3 className="title-1 text-white">{benefit.title}</h3>
                        <p className="body-6 text-[#9B9B9B]">{benefit.detail}</p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        </ScrollReveal>

        {/* 4. Mandatory Tagline Reveal Section (B11) */}
        <TaglineReveal lines={TAGLINE_LINES} />

        {/* 5. How it works */}
        <ScrollReveal>
          <section
            id="how-it-works"
            className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-16"
          >
            <div className="flex max-w-[680px] flex-col gap-3">
              <span className="caption-3 text-[#9B9B9B]">How it works</span>
              <h2 className="heading-3 text-white">
                From first click to confirmed appointment in three steps
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => (
                <Card key={item.step} className="p-6">
                  <div className="flex flex-col gap-4">
                    <span className="caption-3 font-mono text-[#9B9B9B]">
                      {item.step}
                    </span>
                    <div className="flex flex-col gap-2">
                      <h3 className="title-1 text-white">{item.title}</h3>
                      <p className="body-6 text-[#9B9B9B]">{item.detail}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* 6. Social Proof */}
        <ScrollReveal>
          <section
            id="proof"
            className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-16"
          >
            <div className="flex max-w-[680px] flex-col gap-3">
              <span className="caption-3 text-[#9B9B9B]">
                Sample local business scenarios
              </span>
              <h2 className="heading-3 text-white">
                Designed for clinics, salons, and field service teams
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {PROOF_CARDS.map((card) => (
                <article
                  key={card.business}
                  className="flex flex-col justify-between gap-6 rounded-3xl border border-[#313131] bg-[#181818] p-6"
                >
                  <div className="flex flex-col gap-4">
                    <Badge className="w-fit font-mono">{card.metric}</Badge>
                    <p className="body-3 text-white">{card.quote}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="title-4 text-white">{card.person}</span>
                    <span className="caption-2 text-[#9B9B9B]">
                      {card.business} · {card.category}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* 7. FAQ */}
        <ScrollReveal>
          <section
            id="faq"
            className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-16"
          >
            <div className="flex max-w-[680px] flex-col gap-3">
              <span className="caption-3 text-[#9B9B9B]">FAQ</span>
              <h2 className="heading-3 text-white">
                Common questions before getting started
              </h2>
            </div>

            <Accordion type="single" collapsible className="flex flex-col gap-3">
              {FAQ_ITEMS.map((item, index) => (
                <AccordionItem key={item.question} value={`faq-${index}`}>
                  <AccordionTrigger>{item.question}</AccordionTrigger>
                  <AccordionContent>{item.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        </ScrollReveal>

        {/* 8. Risk Reversal + Final CTA */}
        <ScrollReveal>
          <section className="mx-auto w-full max-w-[1120px] px-4 py-16">
            <Card className="p-8 md:p-12">
              <div className="flex flex-col items-start gap-6 max-w-[680px]">
                <div className="flex items-center gap-2 text-[#9B9B9B]">
                  <ShieldCheck size={20} weight="bold" className="text-white" />
                  <span className="caption-1 text-white">
                    14 day free trial · Cancel anytime · Export your data
                  </span>
                </div>

                <h2 className="heading-2 text-white">
                  Ready to turn local inquiries into booked visits?
                </h2>

                <p className="body-3 text-[#9B9B9B]">
                  Launch your booking page today and connect your n8n workflows
                  in minutes.
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <Button size="md" onClick={() => setTrialOpen(true)}>
                    <span>{HERO_COPY.ctaLabel}</span>
                    <ArrowRight size={16} weight="bold" />
                  </Button>
                  <div className="flex items-center gap-2 text-[#9B9B9B]">
                    <CheckCircle size={16} weight="bold" />
                    <span className="caption-2">No credit card required</span>
                  </div>
                </div>
              </div>
            </Card>
          </section>
        </ScrollReveal>
      </main>

      {/* Footer */}
      <footer className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-4 px-4 py-12 text-[#9B9B9B]">
        <div className="flex items-center gap-2">
          <CalendarCheck size={18} weight="bold" className="text-white" />
          <span className="caption-1 text-white">Deskflow</span>
        </div>

        <div className="flex items-center gap-6">
          <Link
            href="/login"
            className="caption-2 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="caption-2 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded"
          >
            Create account
          </Link>
          <Link
            href="/privacy"
            className="caption-2 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded"
          >
            Privacy policy
          </Link>
          <Link
            href="/terms"
            className="caption-2 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded"
          >
            Terms of service
          </Link>
        </div>
      </footer>

      <TrialDialog open={trialOpen} onOpenChange={setTrialOpen} />
    </div>
  );
}
