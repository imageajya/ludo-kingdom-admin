// Never derive provider destinations from request headers or caller input.
export function paymentDestinations() {
  const origin = "https://ludo-lounge-control.lovable.app";
  return {
    redirectUrl: `${origin}/deposit`,
    callbackUrl: `${origin}/api/mxpay/callback`,
  };
}