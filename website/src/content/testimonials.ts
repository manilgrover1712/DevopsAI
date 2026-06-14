export type Testimonial = {
  quote: string;
  name: string;
  role: string;
  initials: string;
};

/**
 * Placeholder social proof — credible but clearly swappable.
 * Replace with real quotes/logos before a public launch.
 */
export const testimonials: Testimonial[] = [
  {
    quote:
      "The confirm-before-execute flow is the part that sold our platform team. We get the speed of natural language without handing the keys to a black box.",
    name: "A. Rivera",
    role: "Platform Lead",
    initials: "AR",
  },
  {
    quote:
      "Asking ‘why is the api pod crash-looping’ and getting a real answer with the logs attached has cut our triage time noticeably.",
    name: "J. Okafor",
    role: "Site Reliability Engineer",
    initials: "JO",
  },
  {
    quote:
      "Cost Explorer and the IAM analyzer in the same place we run our clusters means fewer tabs and fewer surprises on the bill.",
    name: "M. Chen",
    role: "DevOps Manager",
    initials: "MC",
  },
];
