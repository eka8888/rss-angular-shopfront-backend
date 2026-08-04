export interface ProductResponse {
  id: string;
  name: string;
  price: number;
  description: string | null;
  categoryId: string | null;
  image: string | null;
  detailedImage: string | null;
  createdAt: string;
  lastModifiedAt: string;
}

export interface ProductListResponse {
  items: ProductResponse[];
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}
