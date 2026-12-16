/** 에버노트 노트 하나를 알로노트로 옮길 때 쓰는 중간 데이터. */
export interface ImportedNote {
  title: string;
  /** ENML을 바꾼 HTML. 첨부 위치는 resolveResourceUrl이 만든 주소를 가리킨다. */
  html: string;
  /** 검색용 평문(태그 없이 본문 글자만). */
  text: string;
  tags: string[];
  /** ISO 8601 문자열. ENEX에 없으면 null. */
  createdAt: string | null;
  updatedAt: string | null;
  author: string | null;
  /** 웹 클리퍼로 스크랩한 노트의 원본 주소. */
  sourceUrl: string | null;
  attachments: ImportedAttachment[];
  /** Evernote v10 내보내기에 들어 있는 할 일(<task>). */
  tasks: ImportedTask[];
  /** 본문의 체크박스(en-todo) 개수와 완료 개수. */
  checklist: { total: number; checked: number };
}

export interface ImportedAttachment {
  /** 데이터의 MD5 16진수. ENML의 <en-media hash>와 같은 값. */
  hash: string;
  mimeType: string;
  fileName: string | null;
  sourceUrl: string | null;
  width: number | null;
  height: number | null;
  size: number;
  data: Buffer;
}

export interface ImportedTask {
  title: string;
  completed: boolean;
  dueAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ParseOptions {
  /**
   * 첨부 하나를 본문에서 가리킬 주소를 만든다.
   * 기본값은 `attachment:<hash>`로, 저장한 뒤 실제 주소로 바꾸면 된다.
   */
  resolveResourceUrl?: (attachment: ImportedAttachment) => string;
}
