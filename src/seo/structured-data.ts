import { getSeoPage, isIndexablePath, shareImageHeight, shareImageWidth, siteName, siteOrigin, type SeoPage } from './pages';

const organizationId = siteOrigin + '/#organization';
const websiteId = siteOrigin + '/#website';
const area = [
  { '@type': 'City', name: 'Москва' },
  { '@type': 'AdministrativeArea', name: 'Московская область' },
];

export function structuredData(path: string, page: SeoPage, image: string) {
  const url = new URL(path, siteOrigin).href;
  const organization = {
    '@type': 'HomeAndConstructionBusiness',
    '@id': organizationId,
    name: siteName,
    legalName: 'ООО «Городские покрытия»',
    url: siteOrigin + '/',
    logo: { '@type': 'ImageObject', url: siteOrigin + '/apple-touch-icon.png', width: 180, height: 180 },
    telephone: '+79680969191',
    email: 'office@gorodskie-pokrytiya.ru',
    areaServed: area,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Пресненская набережная, д. 12, помещ. 3/44',
      addressLocality: 'Москва',
      postalCode: '123112',
      addressCountry: 'RU',
    },
  };
  const website = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: siteName,
    url: siteOrigin + '/',
    inLanguage: 'ru-RU',
    publisher: { '@id': organizationId },
  };

  const hierarchy = ['/'];
  const segments = path.split('/').filter(Boolean);
  for (let count = 1; count <= segments.length; count++) {
    hierarchy.push('/' + segments.slice(0, count).join('/') + '/');
  }
  const crumbs = hierarchy.filter(isIndexablePath).map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: getSeoPage(item)!.label,
    item: new URL(item, siteOrigin).href,
  }));
  const breadcrumbId = crumbs.length > 1 ? url + '#breadcrumb' : undefined;
  const webpage = {
    '@type': path === '/kontakty/' ? 'ContactPage' : path === '/o-kompanii/' ? 'AboutPage' : 'WebPage',
    '@id': url + '#webpage',
    url,
    name: page.title,
    description: page.description,
    inLanguage: 'ru-RU',
    isPartOf: { '@id': websiteId },
    primaryImageOfPage: { '@type': 'ImageObject', url: image, width: shareImageWidth, height: shareImageHeight },
    ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
    ...(page.service ? { mainEntity: { '@id': url + '#service' } } : {}),
  };
  const graph: object[] = [organization, website, webpage];

  if (breadcrumbId) {
    graph.push({ '@type': 'BreadcrumbList', '@id': breadcrumbId, itemListElement: crumbs });
  }
  if (page.service) {
    graph.push({
      '@type': 'Service',
      '@id': url + '#service',
      name: page.service,
      description: page.description,
      url,
      provider: { '@id': organizationId },
      areaServed: area,
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}
