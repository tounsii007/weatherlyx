import { SetMetadata } from '@nestjs/common';

import { PUBLIC, PREMIUM } from './jwt-auth.guard.js';

export const Public  = () => SetMetadata(PUBLIC,  true);
export const Premium = () => SetMetadata(PREMIUM, true);
