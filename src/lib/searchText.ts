/**
 * What the person typed in a list's search, per list: kept in sessionStorage, never in the address,
 * since it may be a document number or an email (data-model "List search text"). Sign-out clears it.
 */
export const searchText = {
  get: (list: 'clients' | 'staff') => sessionStorage.getItem(`virtue.search.${list}`) ?? '',
  set: (list: 'clients' | 'staff', text: string) => sessionStorage.setItem(`virtue.search.${list}`, text),
}
