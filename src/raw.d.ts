// Vite `?raw` imports: the file content as a string
declare module "*?raw" {
  const content: string;
  export default content;
}
