export const searchText = {
  get: (list: 'clients' | 'staff') => sessionStorage.getItem(`virtue.search.${list}`) ?? '',
  set: (list: 'clients' | 'staff', text: string) => sessionStorage.setItem(`virtue.search.${list}`, text),
}
