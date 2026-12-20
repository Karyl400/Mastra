import { loginRequestRoute, loginVerifyRoute } from '../dashboard-login/login.route';
import { dashboardMetricsRoute, dashboardPageRoute } from '../dashboard.route';
import { recruitmentMetricsRoute, recruitmentPageRoute } from './recruitment.route';

export const dashboardRoutes = [
  dashboardPageRoute,
  dashboardMetricsRoute,
  recruitmentPageRoute,
  recruitmentMetricsRoute,
  loginRequestRoute,
  loginVerifyRoute,
];
