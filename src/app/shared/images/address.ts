/** Where an image is. It never changes, so the browser asks for it only once. */
export const address = (image: string) => `/api/v1/images/${image}`;

/** The same one for the lists. The images of the tokens do not have it, because they are already small. */
export const smallAddress = (image: string) => `${address(image)}/small`;
