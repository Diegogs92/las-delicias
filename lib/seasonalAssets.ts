export const isNavidad = () => {
  const now = new Date();
  const month = now.getMonth() + 1; // 1-12
  const day = now.getDate();
  // Desde 1 de diciembre hasta 6 de enero inclusive
  return (month === 12 && day >= 1) || (month === 1 && day <= 6);
};

export const getSeasonalLogo = () => (isNavidad() ? '/logo-navidad.svg' : '/logo-las-delicias.svg');
