/**
 * LAVIE-03B: the part of `docx@9.16.2` that the Word export uses, typed for
 * the browser (see `lavieDocxRuntime.js`).
 */
export declare const AlignmentType: {
  readonly LEFT: "left";
  readonly CENTER: "center";
  readonly RIGHT: "right";
};
export type AlignmentValue = (typeof AlignmentType)[keyof typeof AlignmentType];

export declare const HeadingLevel: {
  readonly HEADING_1: "Heading1";
  readonly HEADING_2: "Heading2";
  readonly HEADING_3: "Heading3";
  readonly HEADING_4: "Heading4";
  readonly HEADING_5: "Heading5";
  readonly HEADING_6: "Heading6";
};
export type HeadingValue = (typeof HeadingLevel)[keyof typeof HeadingLevel];

export declare const WidthType: {
  readonly PERCENTAGE: "pct";
  readonly DXA: "dxa";
};

export interface TextRunOptions {
  readonly text?: string;
  readonly bold?: boolean;
  readonly italics?: boolean;
  readonly strike?: boolean;
  readonly font?: string;
  /** Half-points. */
  readonly size?: number;
  readonly break?: number;
}

export declare class TextRun {
  constructor(options: TextRunOptions | string);
}

export interface ParagraphOptions {
  readonly children?: readonly TextRun[];
  readonly text?: string;
  readonly heading?: HeadingValue;
  readonly alignment?: AlignmentValue;
  readonly indent?: { readonly left?: number };
  readonly spacing?: { readonly before?: number; readonly after?: number };
}

export declare class Paragraph {
  constructor(options: ParagraphOptions | string);
}

export declare class TableCell {
  constructor(options: { readonly children: readonly Paragraph[] });
}

export declare class TableRow {
  constructor(options: {
    readonly children: readonly TableCell[];
    readonly tableHeader?: boolean;
  });
}

export declare class Table {
  constructor(options: {
    readonly rows: readonly TableRow[];
    readonly width?: {
      readonly size: number;
      readonly type: (typeof WidthType)[keyof typeof WidthType];
    };
  });
}

export declare class Footer {
  constructor(options: { readonly children: readonly Paragraph[] });
}

export interface SectionOptions {
  readonly properties?: {
    readonly page?: {
      readonly size?: { readonly width: number; readonly height: number };
    };
  };
  readonly footers?: { readonly default?: Footer };
  readonly children: readonly (Paragraph | Table)[];
}

export declare class Document {
  constructor(options: {
    readonly creator?: string;
    readonly title?: string;
    readonly description?: string;
    readonly sections: readonly SectionOptions[];
  });
}

export declare class Packer {
  static toBlob(document: Document): Promise<Blob>;
}
