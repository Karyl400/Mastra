import { onboardingVideoRoute } from '../../features/onboarding/infrastructure/handlers/onboarding-video.route';
import { bookingPageRoute, bookingSlotsRoute, bookingSubmitRoute } from '../booking/booking.route';
import { observabilityPageRoute, observabilitySignalsRoute } from '../observability.route';
import { dashboardRoutes } from '../recruitment-dashboard/dashboard-routes';

export const publicRoutes = [
  ...dashboardRoutes,
  observabilityPageRoute,
  observabilitySignalsRoute,
  onboardingVideoRoute,
  bookingPageRoute,
  bookingSlotsRoute,
  bookingSubmitRoute,
];
