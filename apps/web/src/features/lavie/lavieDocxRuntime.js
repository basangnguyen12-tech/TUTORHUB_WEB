// LAVIE-03B: the only import of `docx` (MIT). Its published typings pull
// Node's global types into the browser program (`/// <reference types="node" />`,
// which turns every `setTimeout` into `NodeJS.Timeout`), so TypeScript sees
// the narrow browser surface in `lavieDocxRuntime.d.ts` instead.
export {
  AlignmentType,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
