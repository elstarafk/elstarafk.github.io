/* Starafk · ajustes que puedes cambiar sin tocar el resto del código. */
(function (SF) {
  'use strict';

  SF.config = {
    /* Dirección del servidor de comentarios (Waline), SIN barra final. Ejemplo:
         commentsServer: 'https://starafk-comentarios.vercel.app',
       Mientras esté vacío, los comentarios muestran un aviso de "muy pronto" y la
       web no se conecta a ningún servidor. */
    commentsServer: 'https://elstarafk-opiniones.vercel.app',

    nickMax: 20,        /* máximo de letras del apodo */
    textMax: 500,       /* máximo de letras de un comentario */
    boardCount: 50,     /* comentarios que muestra el tablón al abrirlo */
    boardMore: 50,      /* cuántos más se añaden al pulsar "VER MÁS" */
    boardMax: 200,      /* máximo que puede mostrar el tablón */
    pollSeconds: 60     /* cada cuántos segundos se buscan comentarios nuevos (solo con la pestaña visible) */
  };

  /* La foto de la portada. Mientras "src" esté vacío se ve la ilustración del muñeco de nieve.
     Para poner tu foto: súbela a la carpeta img/ y escribe aquí su nombre, por ejemplo:
         src: 'img/foto.jpg',
     (y cambia "alt" por una descripción corta de lo que se ve, para accesibilidad). */
  SF.photo = {
    src: '',
    alt: 'Ilustración pixelada de un muñeco de nieve con bufanda roja',
    title: 'La foto'
  };
})(window.SF = window.SF || {});
