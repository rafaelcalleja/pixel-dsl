import { esLocale, type IssueCode, type IssueTemplateContext } from "../locales/es.ts";

export interface PixelDslIssue {
  readonly code: IssueCode;
  readonly path: readonly string[];
  readonly message: string;
  readonly details?: IssueTemplateContext;
}

export function createIssue(
  code: IssueCode,
  path: readonly string[],
  details: IssueTemplateContext = {},
): PixelDslIssue {
  return Object.freeze({
    code,
    path: Object.freeze([...path]),
    message: esLocale[code](details),
    details: Object.freeze({ ...details }),
  });
}

export interface FlattenedPixelDslError {
  readonly formErrors: readonly string[];
  readonly fieldErrors: Readonly<Record<string, readonly string[]>>;
}

/**
 * Deterministic compilation/validation error modeled 1:1 after ZodError.
 */
export class PixelDslError extends Error {
  readonly issues: readonly PixelDslIssue[];

  constructor(issues: readonly PixelDslIssue[]) {
    const summary = issues
      .map((issue) => {
        const prefix = issue.path.length > 0 ? `[${issue.path.join(".")}] ` : "";
        return `${prefix}${issue.message}`;
      })
      .join("\n");
    super(`Error al compilar Pixel Art Function:\n${summary}`);
    this.name = "PixelDslError";
    this.issues = Object.freeze([...issues]);
  }

  flatten(): FlattenedPixelDslError {
    const formErrors: string[] = [];
    const fieldMap: Record<string, string[]> = {};

    for (const issue of this.issues) {
      if (issue.path.length === 0) {
        formErrors.push(issue.message);
      } else {
        const key = issue.path.join(".");
        const list = fieldMap[key] ?? (fieldMap[key] = []);
        list.push(issue.message);
      }
    }

    return {
      formErrors,
      fieldErrors: fieldMap,
    };
  }
}

export type SafeCompileResult<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: PixelDslError };
