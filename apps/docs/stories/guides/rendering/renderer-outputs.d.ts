declare module "*&as=renderer-outputs" {
  const outputs: Readonly<{
    plain: string;
    ansi: string;
    html: string;
  }>;
  export default outputs;
}
