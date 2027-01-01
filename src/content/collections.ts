/**
 * Sets of TFN stories chosen by hand. To change one, edit the story numbers here.
 * The number is the one in the website editor's address: post.php?post=6970.
 */
export type Collection = { id: string; title: string; note: string; stories: number[] };

export const COLLECTIONS: Collection[] = [
  { id: 'first-round', title: 'Raising your first round', note: 'Who writes early cheques, how to reach them and what to protect', stories: [6970, 6650, 5700, 6967, 5653] },
  { id: 'schemes', title: 'Government money and perks', note: 'Grants, schemes and credits that cost no equity', stories: [5662, 7003, 6913, 5566] },
  { id: 'how-they-built-it', title: 'How they built it', note: 'Founders on rejections, pivots and closing down', stories: [6721, 6932, 7012, 5643, 4884] },
  { id: 'start-small', title: 'Start with a small budget', note: 'Costs, machines and margins, worked out for you', stories: [6939, 6687, 6330] },
];
