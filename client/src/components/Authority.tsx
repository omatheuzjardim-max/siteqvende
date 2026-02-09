import { Section } from "@/components/ui/section";
import { Ghost, Star } from "lucide-react";

export function Authority() {
  return (
    <Section id="about">
      <div className="max-w-4xl mx-auto bg-gradient-to-b from-white/[0.08] to-transparent p-1 rounded-[2rem]">
        <div className="bg-card rounded-[1.9rem] p-8 md:p-12 border border-white/5">
          <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
            <div className="shrink-0 relative">
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-full overflow-hidden bg-white/10 flex items-center justify-center border-2 border-white/20">
                 {/* Placeholder for profile - using an icon for the ghost theme */}
                 <Ghost className="w-16 h-16 md:w-20 md:h-20 text-white/80" />
              </div>
              <div className="absolute bottom-2 right-2 bg-green-500 w-6 h-6 rounded-full border-4 border-card" title="Online" />
            </div>
            
            <div className="flex-1 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                <div className="flex text-yellow-500">
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                </div>
                <span className="text-sm text-muted-foreground">Senior Level</span>
              </div>
              
              <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
                Say hello to your new <br/> senior designer
              </h2>
              <p className="text-lg text-muted-foreground mb-6">
                All the benefits of hiring in-house, without the long term commitment. You'll work directly with me on every project. Think of me as one of your team.
              </p>
              
              <div className="inline-flex flex-col sm:flex-row gap-8 text-sm font-medium text-white/80 p-6 rounded-xl bg-white/5 border border-white/5">
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Experience</div>
                  <div>12+ Years</div>
                </div>
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Status</div>
                  <div className="text-green-400">Available</div>
                </div>
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Location</div>
                  <div>Remote (Global)</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
