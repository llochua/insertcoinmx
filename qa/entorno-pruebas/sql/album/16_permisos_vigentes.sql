-- Producción no deja que la llave de servidor llame a estas tres: solo la sesión del propio jugador.
revoke execute on function public.icmx_my_bonus(),public.icmx_my_free(),public.icmx_shop_buyer_kind() from service_role;
