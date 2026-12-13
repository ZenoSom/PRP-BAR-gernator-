declare module 'jsbarcode' {
  export interface JsBarcodeEncoding {
    data: string;
    text: string;
    options?: Record<string, unknown>;
  }

  export interface JsBarcodeDataTarget {
    encodings?: JsBarcodeEncoding[];
  }

  export interface JsBarcodeOptions {
    format?: 'CODE128' | 'CODE128A' | 'CODE128B' | 'CODE128C' | string;
    width?: number;
    height?: number;
    displayValue?: boolean;
    text?: string;
    fontOptions?: string;
    font?: string;
    textAlign?: 'left' | 'center' | 'right';
    textPosition?: 'bottom' | 'top';
    textMargin?: number;
    fontSize?: number;
    background?: string;
    lineColor?: string;
    margin?: number;
    marginTop?: number;
    marginBottom?: number;
    marginLeft?: number;
    marginRight?: number;
    valid?: (valid: boolean) => void;
  }

  function JsBarcode(
    element: HTMLElement | SVGElement | string | JsBarcodeDataTarget,
    text: string,
    options?: JsBarcodeOptions
  ): void;

  export default JsBarcode;
}
