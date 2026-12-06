// These Appendix C routes all depart or arrive at a listed Canadian terminal.
// A zero deduction here denotes a US endpoint. Round each billed component to cents.
export function quote(rates, route, tonnes, direction) {
  if (!Number.isFinite(tonnes) || tonnes <= 7.5 || !Number.isInteger(tonnes * 10)
      || !['both','out','back'].includes(direction)) throw new RangeError('Invalid jet weight or direction');
  const km = route.km - route.start - route.end;
  const terminal = Math.round(100 * (rates.terminalBase + rates.temporary) * tonnes ** 0.8);
  const enroute = Math.round(100 * rates.enroute * Math.sqrt(tonnes) * km);
  const legs = [
    {from:route.from, to:route.to, terminal:route.start ? terminal : 0, enroute},
    {from:route.to, to:route.from, terminal:route.end ? terminal : 0, enroute}
  ].filter((_,i) => direction === 'both' || i === Number(direction === 'back'));
  return {km, legs, total:legs.reduce((sum, leg) => sum + leg.terminal + leg.enroute, 0)};
}
