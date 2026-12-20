import type { LoginDeps } from '../../features/dashboard/application/login/login-services';
import { rulesFromEnv } from '../../features/dashboard/domain/login/login-access';
import { DrizzleLoginCodeRepository } from '../../features/dashboard/infrastructure/repositories/login/drizzle-login-code.repository';
import { DrizzleDirectoryRepository } from '../../features/directory/infrastructure/repositories/drizzle-directory.repository';
import { textEmailBody } from '../../features/notification/domain/services/email-body';
import { createEmailProvider } from '../../features/notification/infrastructure/providers/email-provider.factory';

const CODE_SUBJECT = 'Ton code de connexion aux tableaux de bord';

const codeBody = (code: string) =>
  textEmailBody(
    `Ton code : ${code}\n\nIl est valable 10 minutes et ne sert qu’une fois. ` +
      'Si tu n’as rien demandé, ignore ce message.',
  );

let wired: LoginDeps | null = null;

export function loginDeps(): LoginDeps {
  if (wired) {
    return wired;
  }
  const directory = new DrizzleDirectoryRepository();
  const email = createEmailProvider();
  wired = {
    findMember: (address) => directory.findByEmail(address),
    codes: new DrizzleLoginCodeRepository(),
    sendCode: (to, code) => email.sendEmail(to, CODE_SUBJECT, codeBody(code)),
    rules: rulesFromEnv(),
    secret: process.env.DASHBOARD_TOKEN?.trim() ?? '',
    now: () => new Date(),
  };
  return wired;
}
