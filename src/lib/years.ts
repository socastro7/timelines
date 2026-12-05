/** How a year is written on the line: 500 BC, 1 AD is handled by the axis, 1969. */
export const fmtYear = (y: number) => (y < 0 ? `${-Math.round(y)} BC` : `${Math.round(y)}`);
