// An owner's username is the phone number as digits (0812345678), but screens show it as 08-1234-5678 and owners
// type it that way. A name that reads as a Thai phone number is sent in the stored form (one rule with the core);
// any other name is sent as typed.
import { thaiPhone } from '../../../../backend/core/src/lib/domain/policies/PhonePolicy.js'

export function signInName(typed) {
  const name = String(typed ?? '').trim()
  return thaiPhone(name) || name
}
