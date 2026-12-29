/** With { loader: 'file' }, what is imported is the address of the file. */
declare module '*.glb' {
  const address: string;
  export default address;
}

declare module '*.webp' {
  const address: string;
  export default address;
}
