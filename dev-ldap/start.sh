# Starts from the same accounts every time, with a new certificate. TEST_ACCOUNTS adds learner-0, learner-1, ...
set -e
rm -rf /data/* /tls/*
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=ldap -addext subjectAltName=DNS:ldap \
  -keyout /tls/ldap.key -out /tls/ldap.crt 2>/dev/null
{
  cat /ldap/accounts.ldif
  i=0
  while [ "$i" -lt "${TEST_ACCOUNTS:-0}" ]; do
    printf '\ndn: uid=learner-%s,dc=example,dc=test\nobjectClass: inetOrgPerson\nuid: learner-%s\ncn: Learner %s\nsn: %s\nuserPassword: fake-password\n' "$i" "$i" "$i" "$i"
    i=$((i + 1))
  done
} | slapadd -q -f /ldap/slapd.conf
exec slapd -d 0 -f /ldap/slapd.conf -h "ldap://:1389 ldaps://:1636"
