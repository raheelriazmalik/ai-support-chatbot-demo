export interface Product {
  id: string;
  name: string;
  category: string;
  priceCad: number;
  description: string;
  materials: string[];
  colors: string[];
  sizes: string[];
  /** Units in stock per size. */
  stock: Record<string, number>;
}

export type OrderStatus = "processing" | "shipped" | "delivered" | "delayed" | "returned" | "cancelled";

export interface OrderItem {
  productId: string;
  name: string;
  size: string;
  quantity: number;
  priceCad: number;
}

export interface Order {
  orderNumber: string;
  email: string;
  placedAt: string;
  status: OrderStatus;
  shippingMethod: string;
  carrier: string | null;
  trackingNumber: string | null;
  estimatedDelivery: string | null;
  deliveredAt: string | null;
  delayReason?: string;
  refundStatus?: string;
  items: OrderItem[];
  totalCad: number;
}

/** Where a piece of knowledge came from, shown to the user as a "source" chip. */
export interface SourceRef {
  /** Stable id of the document, e.g. "returns-policy". */
  docId: string;
  /** Human-friendly document name, e.g. "Returns Policy". */
  title: string;
  /** Heading or product name inside the document. */
  section: string;
}

export interface Chunk {
  id: string;
  text: string;
  source: SourceRef;
}

export interface EmbeddedChunk extends Chunk {
  embedding: number[];
}

export interface VectorIndex {
  embeddingModel: string;
  dimensions: number;
  createdAt: string;
  chunks: EmbeddedChunk[];
}

export interface RetrievedChunk extends Chunk {
  score: number;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  topScore: number;
  /** True when the best match is above the configured confidence threshold. */
  confident: boolean;
}
