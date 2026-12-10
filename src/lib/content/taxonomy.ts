export const topics = [
  { slug: "daily-life", label: "Daily life" },
  { slug: "food", label: "Food" },
  { slug: "family", label: "Family" },
  { slug: "getting-around", label: "Getting around" },
  { slug: "culture", label: "Culture" },
] as const;

export type TopicSlug = (typeof topics)[number]["slug"];

export const topicSlugs = topics.map((t) => t.slug) as [TopicSlug, ...TopicSlug[]];

export const topicLabel = (slug: TopicSlug): string => topics.find((t) => t.slug === slug)!.label;
