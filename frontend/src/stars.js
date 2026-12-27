/** The rating for a pointer at x on a row of five stars, in quarters from 0.25 to 5. */
export const starsAt = (x, width) => Math.min(5, Math.max(0.25, Math.ceil((x / width) * 20) / 4))

/** A rating as short text: 3.25 is ★★★¼ */
export const starText = (rating) => '★'.repeat(rating) + ['', '¼', '½', '¾'][(rating % 1) * 4]
