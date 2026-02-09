import { BaseLayout } from "@/layouts/BaseLayout";
import { Hero } from "@/components/Hero";
import { Trust } from "@/components/Trust";
import { Problem } from "@/components/Problem";
import { Deliverables } from "@/components/Deliverables";
import { Process } from "@/components/Process";
import { Authority } from "@/components/Authority";
import { Plans } from "@/components/Plans";
import { Testimonials } from "@/components/Testimonials";
import { CTA } from "@/components/CTA";

export default function Home() {
  return (
    <BaseLayout>
      <Hero />
      <Trust />
      <Problem />
      <Deliverables />
      <Process />
      <Authority />
      <Plans />
      <Testimonials />
      <CTA />
    </BaseLayout>
  );
}
