type Props = { /** Alternates the tint down a grid, as in the design. */ tone?: number };

/** The calm tinted card a video shows when it has no picture yet, or when its picture fails to load. It fills the 16:9 box it sits in. */
export function PlaceholderCard({ tone = 0 }: Props) {
  return <span aria-hidden="true" data-placeholder="" className={`absolute inset-0 ${tone % 2 ? "bg-cream" : "bg-coral-tint"}`} />;
}
