/** Seed lifecycle templates (spec §5.1). Weights total 100 each. */
type P = {
  key: string;
  name: string;
  description: string;
  weight: number;
  defaultDays: number;
  checklist: string[];
};

export const SEED_TEMPLATES: { id: string; name: string; description: string; phases: P[] }[] = [
  {
    id: "web_vendor",
    name: "Web Project (Vendor-based)",
    description: "A website or web app built by an external vendor.",
    phases: [
      {
        key: "vendor_hunting",
        name: "Vendor Hunting",
        description: "Find and shortlist capable vendors.",
        weight: 5,
        defaultDays: 7,
        checklist: ["Shortlist at least 3 vendors", "Collect proposals and quotes"],
      },
      {
        key: "vendor_selection",
        name: "Vendor Selection",
        description: "Evaluate proposals and appoint a vendor.",
        weight: 5,
        defaultDays: 5,
        checklist: ["Compare proposals", "Sign agreement / issue PO"],
      },
      {
        key: "requirement_gathering",
        name: "Requirement Gathering",
        description: "Agree scope, sitemap and requirements.",
        weight: 10,
        defaultDays: 10,
        checklist: ["Requirements document signed off", "Sitemap and scope approved"],
      },
      {
        key: "development",
        name: "Development",
        description: "Design and build.",
        weight: 45,
        defaultDays: 45,
        checklist: ["Design approved", "Staging site shared"],
      },
      {
        key: "testing",
        name: "Testing",
        description: "QA and user acceptance testing.",
        weight: 15,
        defaultDays: 14,
        checklist: ["UAT completed", "All critical bugs fixed"],
      },
      {
        key: "deployment",
        name: "Deployment",
        description: "Go live on production.",
        weight: 10,
        defaultDays: 5,
        checklist: ["Domain and hosting configured", "Go-live checklist done"],
      },
      {
        key: "live",
        name: "Live",
        description: "Handover and post-launch support.",
        weight: 10,
        defaultDays: 3,
        checklist: ["Handover and training done", "Post-launch review held"],
      },
    ],
  },
  {
    id: "simple",
    name: "Simple (To Do / In Progress / Review / Done)",
    description: "A lightweight four-step flow for small pieces of work.",
    phases: [
      {
        key: "to_do",
        name: "To Do",
        description: "Planned, not started.",
        weight: 10,
        defaultDays: 3,
        checklist: [],
      },
      {
        key: "in_progress",
        name: "In Progress",
        description: "Being worked on.",
        weight: 60,
        defaultDays: 14,
        checklist: [],
      },
      {
        key: "review",
        name: "Review",
        description: "Checked and approved.",
        weight: 20,
        defaultDays: 3,
        checklist: ["Reviewed and approved"],
      },
      {
        key: "done",
        name: "Done",
        description: "Closed out.",
        weight: 10,
        defaultDays: 1,
        checklist: [],
      },
    ],
  },
  {
    id: "event",
    name: "Event",
    description: "Conferences, launches and other events.",
    phases: [
      {
        key: "concept_budget",
        name: "Concept & Budget",
        description: "Objectives, format and budget approval.",
        weight: 10,
        defaultDays: 7,
        checklist: ["Budget approved", "Event brief agreed"],
      },
      {
        key: "venue_vendors",
        name: "Venue & Vendor Booking",
        description: "Venue, catering, AV and other vendors.",
        weight: 15,
        defaultDays: 14,
        checklist: ["Venue booked", "Catering confirmed", "AV / production booked"],
      },
      {
        key: "promotion",
        name: "Promotion & Registration",
        description: "Invitations, marketing and registrations.",
        weight: 20,
        defaultDays: 21,
        checklist: ["Invitations sent", "Registration open"],
      },
      {
        key: "logistics",
        name: "Logistics & Rehearsal",
        description: "Run sheet, materials and rehearsal.",
        weight: 20,
        defaultDays: 10,
        checklist: ["Run sheet final", "Rehearsal done"],
      },
      {
        key: "event_day",
        name: "Event Day",
        description: "Deliver the event.",
        weight: 25,
        defaultDays: 1,
        checklist: ["Event delivered"],
      },
      {
        key: "wrap_up",
        name: "Wrap-up & Report",
        description: "Payments, feedback and report.",
        weight: 10,
        defaultDays: 5,
        checklist: ["Vendors paid", "Post-event report shared"],
      },
    ],
  },
];
