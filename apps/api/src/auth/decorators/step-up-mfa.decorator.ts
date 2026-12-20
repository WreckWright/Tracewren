import { SetMetadata } from '@nestjs/common';

export const REQUIRE_STEP_UP_MFA_KEY = 'requireStepUpMfa';

/** Marks an endpoint as requiring a TOTP step-up verification within the last 10 minutes (FR-1.3c). */
export const RequireStepUpMfa = () => SetMetadata(REQUIRE_STEP_UP_MFA_KEY, true);
