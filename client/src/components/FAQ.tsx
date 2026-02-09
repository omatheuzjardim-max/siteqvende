import { Section } from "@/components/ui/section";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function FAQ() {
  const faqs = [
    {
      question: "Who will I be working with?",
      answer: "You'll work directly with a senior designer with 12+ years of experience. No junior designers, no account managers. Just direct collaboration with the person doing the work."
    },
    {
      question: "Is there a limit to how many projects I can have?",
      answer: "You can add as many design requests to your queue as you like, and they will be delivered one by one."
    },
    {
      question: "Why only 1 active project at a time?",
      answer: "This ensures the highest quality and focus on each task. By dedicating 100% attention to one request at a time, we can maintain a fast 2-3 day turnaround."
    },
    {
      question: "How much work can I expect each month?",
      answer: "On average, most clients receive 10-15 completed design requests per month, depending on the complexity of the tasks."
    },
    {
      question: "How do I request designs?",
      answer: "Requests are managed through your dedicated Trello board. You can add docs, Loom videos, or even sketches to explain your requirements."
    },
    {
      question: "How does the pause feature work?",
      answer: "Billing cycles are based on a 31-day period. If you use the service for 20 days and then pause, your remaining 11 days of service will be saved for whenever you need them in the future."
    },
    {
      question: "Who has ownership of the design work?",
      answer: "You do. All design work is 100% yours once it's delivered."
    },
    {
      question: "Do you have a refund policy?",
      answer: "Due to the high-quality nature of the work, no refunds will be issued. However, revisions are unlimited to ensure you're happy with the result."
    }
  ];

  return (
    <Section id="faq" className="bg-background">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-4xl md:text-5xl font-display font-bold mb-12 text-center">FAQs</h2>
        <Accordion type="single" collapsible className="w-full">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="border-white/10">
              <AccordionTrigger className="text-left text-lg hover:no-underline hover:text-white/80 transition-colors">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-white/60 text-base leading-relaxed">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </Section>
  );
}
