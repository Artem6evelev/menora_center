export async function uploadEventImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024)
    throw new Error("Выберите файл JPEG, PNG или WebP до 4 МБ.");
  const response = await fetch("/api/staff/event-image", {
    method: "POST", credentials: "same-origin", body: file, signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error("Не удалось загрузить изображение.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string")
    throw new Error("Не удалось подтвердить загрузку.");
  return data.url;
}
