// Tiptap JSON 문서에서 검색용 평문을 뽑는다.
type Node = { type?: string; text?: string; content?: Node[] };

const BLOCK_TYPES = new Set(["paragraph", "heading", "listItem", "taskItem", "blockquote", "codeBlock"]);

export function extractText(doc: unknown): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.text) parts.push(node.text);
    node.content?.forEach(walk);
    if (node.type && BLOCK_TYPES.has(node.type)) parts.push("\n");
  };
  if (doc && typeof doc === "object") walk(doc as Node);
  return parts.join("").replace(/\n{2,}/g, "\n").trim();
}
