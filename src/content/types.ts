export type Image = { url: string; cardUrl: string; alt?: string; width?: number; height?: number };
export type Author = { id: number; name: string; slug?: string; avatar?: string; bio?: string };
export type Category = { id: number; name: string; slug: string; description?: string; parent?: number; count?: number };
export type Tag = { id: number; name: string; slug: string };

export type Article = {
  id: number;
  title: string;
  slug: string;
  url: string;
  excerpt: string;
  /** Empty for list items. Load the full article with getArticle(). */
  html: string;
  publishedAt: string;
  updatedAt: string;
  author?: Author;
  image?: Image;
  categories: Category[];
  tags: Tag[];
};

export type ArticlePage = { items: Article[]; page: number; total: number; hasNextPage: boolean };
export type SitePage = { id: number; title: string; slug: string; html: string; url: string };
