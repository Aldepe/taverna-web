import { address } from '../../../shared/images/address';
import { loadPieces, loadTexture } from '../../../shared/scene/images';
import { Images } from '../scene/stage';

/** The images of the table, straight from the server. */
export const tableImages = (campaign: string): Omit<Images, 'outline'> => ({
  map: (image, biggest) => loadTexture(address(image), biggest),
  face: (image) => loadTexture(address(image)),
  piece: (map) => loadPieces(`/api/v1/campaigns/${campaign}/maps/${map}`),
});
