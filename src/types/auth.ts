/** The parts of a Google profile Cabin reads after "Sign in with Google". */
export type GoogleProfile = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};
