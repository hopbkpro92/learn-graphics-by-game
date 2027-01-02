# A real OpenLDAP with made-up accounts, for development and tests only. Nothing here is secret.
FROM alpine:3.22
RUN apk add --no-cache openldap openldap-back-mdb openldap-clients openssl \
 && mkdir -p /data /tls && chown ldap:ldap /data /tls
COPY --chown=ldap:ldap slapd.conf accounts.ldif start.sh /ldap/
USER ldap
CMD ["sh", "/ldap/start.sh"]
