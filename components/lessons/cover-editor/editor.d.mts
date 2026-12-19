export interface CoverDraft {
  title: string;
  author: string;
  topic: string;
  photo: HTMLImageElement | null;
  theme: number;
  px: number;
  py: number;
  zoom: number;
  rotation: number;
}
export interface CoverOptions {
  title?: string;
  author?: string;
  topic?: string;
  logo?: string;
  initial?: CoverDraft;
  initialPhoto?: File;
  lang?: "ru" | "he" | "en";
  onApply?: (file: File, draft: CoverDraft) => Promise<void>;
  onClose?: () => void;
}
export declare function mountCover(root: HTMLElement, options: CoverOptions): {
  destroy(): void;
  isBusy(): boolean;
};
