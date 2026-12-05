import { TestBed } from '@angular/core/testing';
import { PaginationComponent } from './pagination';

describe('PaginationComponent', () => {
  function crear(pagina: number, totalPaginas: number) {
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('pagina', pagina);
    fixture.componentRef.setInput('totalPaginas', totalPaginas);
    fixture.detectChanges();
    return fixture;
  }

  it('no se muestra con una sola página', () => {
    const fixture = crear(1, 1);
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });

  it('marca la página actual y emite al cambiar', () => {
    const fixture = crear(2, 3);
    const actual = fixture.nativeElement.querySelector('[aria-current="page"]') as HTMLElement;
    expect(actual.textContent?.trim()).toBe('2');

    const emitidos: number[] = [];
    fixture.componentInstance.cambiar.subscribe((n) => emitidos.push(n));
    (fixture.nativeElement.querySelector('[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    expect(emitidos).toEqual([3]);
  });

  it('resume muchas páginas con puntos suspensivos', () => {
    const fixture = crear(10, 20);
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('…');
    expect(texto).toContain('20');
  });
});
