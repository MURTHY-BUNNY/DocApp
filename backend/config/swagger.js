import swaggerJSDoc from 'swagger-jsdoc';

const errorResponse = {
  description: 'Request failed.',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
};

const routes = [
  ['GET','/api/health','Health','Check backend and database availability','Public'],
  ['POST','/api/auth/signup','Authentication','Register a patient, doctor, or receptionist','Public','RegistrationRequest'],
  ['POST','/api/auth/signup/verify-otp','Authentication','Complete patient signup with OTP','Public','OtpVerification'],
  ['POST','/api/auth/signup/resend-otp','Authentication','Resend patient signup OTP','Public','OtpResend'],
  ['POST','/api/auth/login','Authentication','Sign in','Public','LoginRequest'],
  ['POST','/api/auth/signin','Authentication','Sign in (alias of /login)','Public','LoginRequest'],
  ['GET','/api/auth/session','Authentication','Get current session','Authenticated'],
  ['POST','/api/auth/signout','Authentication','Sign out and clear session cookie','Public'],
  ['POST','/api/auth/verify-otp','Authentication','Verify patient OTP','Public','OtpVerification'],
  ['POST','/api/auth/resend-otp','Authentication','Resend patient OTP','Public','OtpResend'],
  ['GET','/api/catalog/specializations','Catalog','List active specializations','Public'],
  ['GET','/api/catalog/departments','Catalog','List active departments','Public'],
  ['POST','/api/admin/auth/login','Admin','Admin sign in','Public','LoginRequest'],
  ['POST','/api/admin/auth/logout','Admin','Admin sign out','Public'],
  ['GET','/api/admin/auth/session','Admin','Get admin session','Admin'],
  ['GET','/api/admin/dashboard','Dashboard','Admin dashboard summary','Admin'],
  ['GET','/api/admin/audit-logs','Admin','List audit logs','Admin'],
  ['GET','/api/admin/doctors','Admin','List doctors','Admin'],
  ['GET','/api/admin/doctors/{id}','Admin','Get doctor record','Admin'],
  ['POST','/api/admin/doctors/{id}/approve','Admin','Approve doctor','Admin'],
  ['POST','/api/admin/doctors/{id}/reject','Admin','Reject doctor','Admin'],
  ['POST','/api/admin/doctors/{id}/suspend','Admin','Suspend doctor','Admin'],
  ['POST','/api/admin/doctors/{id}/reactivate','Admin','Reactivate doctor','Admin'],
  ['PUT','/api/admin/doctors/{id}/specialization','Admin','Assign doctor specialization','Admin','SpecializationAssignment'],
  ['GET','/api/admin/receptionists','Admin','List receptionists','Admin'],
  ['GET','/api/admin/receptionists/{id}','Admin','Get receptionist record','Admin'],
  ['POST','/api/admin/receptionists/{id}/approve','Admin','Approve receptionist','Admin'],
  ['POST','/api/admin/receptionists/{id}/reject','Admin','Reject receptionist','Admin'],
  ['POST','/api/admin/receptionists/{id}/suspend','Admin','Suspend receptionist','Admin'],
  ['POST','/api/admin/receptionists/{id}/reactivate','Admin','Reactivate receptionist','Admin'],
  ['GET','/api/admin/patients','Admin','List patients','Admin'],
  ['GET','/api/admin/patients/{id}','Admin','Get patient record','Admin'],
  ['PATCH','/api/admin/patients/{id}/status','Admin','Update patient account status','Admin','PatientStatus'],
  ['GET','/api/admin/appointments','Admin','List appointments','Admin'],
  ['GET','/api/admin/appointments/{id}','Admin','Get appointment record','Admin'],
  ['PATCH','/api/admin/appointments/{id}/cancel','Admin','Cancel appointment','Admin'],
  ['GET','/api/admin/specializations','Admin','List specializations','Admin'],
  ['POST','/api/admin/specializations','Admin','Create specialization','Admin','CatalogItem'],
  ['PUT','/api/admin/specializations/{id}','Admin','Update specialization','Admin','CatalogItem'],
  ['PATCH','/api/admin/specializations/{id}/status','Admin','Update specialization status','Admin','CatalogStatus'],
  ['GET','/api/admin/departments','Admin','List departments','Admin'],
  ['POST','/api/admin/departments','Admin','Create department','Admin','CatalogItem'],
  ['PUT','/api/admin/departments/{id}','Admin','Update department','Admin','CatalogItem'],
  ['PATCH','/api/admin/departments/{id}/status','Admin','Update department status','Admin','CatalogStatus'],
  ['GET','/api/admin/profile','Admin','Get admin profile','Admin'],
  ['PUT','/api/admin/profile','Admin','Update admin profile','Admin','AdminProfileUpdate'],
  ['PUT','/api/admin/password','Admin','Change admin password','Admin','PasswordUpdate'],
  ['GET','/api/doctors','Doctors','Search public approved, active doctor directory','Public'],
  ['GET','/api/doctors/{id}','Doctors','Get public doctor profile','Public'],
  ['GET','/api/doctors/{id}/availability','Availability','Get doctor availability','Public'],
  ['GET','/api/doctors/dashboard','Dashboard','Doctor dashboard','Doctor'],
  ['POST','/api/doctors/profile','Doctors','Create doctor profile','Approved Doctor','DoctorProfile'],
  ['GET','/api/doctors/me','Doctors','Get own doctor profile','Doctor'],
  ['PUT','/api/doctors/me','Doctors','Update own doctor profile','Doctor','DoctorProfileUpdate'],
  ['GET','/api/patients/dashboard','Dashboard','Patient dashboard','Patient'],
  ['GET','/api/patients/me','Patients','Get own patient profile','Patient'],
  ['PUT','/api/patients/me','Patients','Update own patient profile','Patient','PatientProfileUpdate'],
  ['GET','/api/patients','Patients','List patients assigned to doctor or clinic receptionist','Approved Doctor or Receptionist'],
  ['GET','/api/receptionists/dashboard','Dashboard','Receptionist dashboard','Receptionist'],
  ['GET','/api/receptionists/me','Receptionists','Get own receptionist profile','Receptionist'],
  ['PUT','/api/receptionists/me','Receptionists','Update own receptionist profile','Receptionist','ReceptionistProfileUpdate'],
  ['GET','/api/appointments','Appointments','List appointments visible to current user','Approved Patient, Doctor, or Receptionist'],
  ['POST','/api/appointments','Appointments','Book appointment (patientId is required for receptionist bookings)','Patient or Receptionist','AppointmentCreate'],
  ['GET','/api/appointments/{id}','Appointments','Get appointment visible to current user','Approved Patient, Doctor, or Receptionist'],
  ['PATCH','/api/appointments/{id}/status','Appointments','Update appointment status','Doctor or Receptionist','AppointmentStatus'],
  ['PATCH','/api/appointments/{id}/cancel','Appointments','Cancel appointment','Patient, Doctor, or Receptionist','Cancellation'],
  ['PATCH','/api/appointments/{id}/reschedule','Appointments','Reschedule appointment','Patient, Doctor, or Receptionist','Reschedule'],
  ['GET','/api/medical-records','Medical Records','List own or assigned clinical records','Patient or Doctor'],
  ['POST','/api/medical-records','Medical Records','Create clinical record','Doctor','MedicalRecordCreate'],
  ['GET','/api/medical-records/{id}','Medical Records','Get own or assigned clinical record','Patient or Doctor'],
  ['PUT','/api/medical-records/{id}','Medical Records','Update clinical record created by current doctor','Doctor','MedicalRecordUpdate'],
  ['GET','/api/prescriptions','Prescriptions','List own or authored prescriptions','Patient or Doctor'],
  ['POST','/api/prescriptions','Prescriptions','Create prescription','Doctor','PrescriptionCreate'],
  ['GET','/api/prescriptions/{id}','Prescriptions','Get own or authored prescription','Patient or Doctor'],
  ['PUT','/api/prescriptions/{id}','Prescriptions','Update prescription created by current doctor','Doctor','PrescriptionUpdate'],
  ['GET','/api/notifications','Notifications','List own notifications','Patient, Doctor, or Receptionist'],
  ['GET','/api/notifications/unread-count','Notifications','Get unread notification count','Patient, Doctor, or Receptionist'],
  ['PATCH','/api/notifications/read-all','Notifications','Mark all own notifications read','Patient, Doctor, or Receptionist'],
  ['PATCH','/api/notifications/{id}/read','Notifications','Mark own notification read','Patient, Doctor, or Receptionist'],
  ['DELETE','/api/notifications/{id}','Notifications','Delete own notification','Patient, Doctor, or Receptionist'],
  ['POST','/api/support/contact','Support','Submit contact enquiry','Public','ContactEnquiry'],
];

const schemas = {
  Error: { type: 'object', properties: { success: { type: 'boolean', example: false }, message: { type: 'string' }, code: { type: 'string' }, errors: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } } } },
  GenericSuccess: { type: 'object', properties: { success: { type: 'boolean', example: true }, message: { type: 'string' } }, additionalProperties: true },
  LoginRequest: { type: 'object', required: ['email','password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' }, rememberMe: { type: 'boolean' } } },
  OtpVerification: { type: 'object', required: ['challengeId'], properties: { challengeId: { type: 'string' }, accessToken: { type: 'string', description: 'OTP provider challenge token, when required.' }, testOtp: { type: 'string', description: 'Only used in configured test mode.' } } },
  OtpResend: { type: 'object', required: ['challengeId'], properties: { challengeId: { type: 'string' } } },
  RegistrationRequest: { type: 'object', required: ['fullName','email','mobile','password','role'], properties: { fullName: { type: 'string' }, email: { type: 'string', format: 'email' }, mobile: { type: 'string' }, password: { type: 'string', format: 'password' }, role: { type: 'string', enum: ['patient','doctor','receptionist'] }, dateOfBirth: { type: 'string', format: 'date' }, gender: { type: 'string' }, registrationNumber: { type: 'string' }, specialization: { type: 'string' }, qualifications: { type: 'string' }, experience: { type: 'integer' }, hospitalName: { type: 'string' }, employeeId: { type: 'string' }, department: { type: 'string' }, shiftTiming: { type: 'string' } } },
  AppointmentCreate: { type: 'object', required: ['doctorId','appointmentDate','startTime','endTime','reason'], properties: { doctorId: { type: 'string' }, patientId: { type: 'string', description: 'Required for receptionist booking; ignored for patient self-booking.' }, appointmentDate: { type: 'string', format: 'date' }, startTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, endTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, type: { type: 'string', enum: ['consultation','follow-up','emergency'] }, reason: { type: 'string', maxLength: 500 } } },
  ContactEnquiry: { type: 'object', required: ['name','email','subject','message'], properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, mobile: { type: 'string' }, category: { type: 'string' }, subject: { type: 'string' }, message: { type: 'string' } } },
  DoctorProfile: { type: 'object', properties: { specialization: { type: 'string' }, qualifications: { type: 'string' }, experience: { type: 'integer' }, consultationFee: { type: 'number' }, hospitalName: { type: 'string' }, location: { type: 'string' }, bio: { type: 'string' }, profilePhoto: { type: 'string' } }, additionalProperties: true },
};

const objectBodySchemas = {
  SpecializationAssignment: { specializationId: { type: 'string' } }, PatientStatus: { accountStatus: { type: 'string', enum: ['active','suspended'] } },
  CatalogItem: { name: { type: 'string' }, description: { type: 'string' } }, CatalogStatus: { isActive: { type: 'boolean' } },
  AdminProfileUpdate: { fullName: { type: 'string' }, email: { type: 'string', format: 'email' } }, PasswordUpdate: { currentPassword: { type: 'string', format: 'password' }, newPassword: { type: 'string', format: 'password' } },
  DoctorProfileUpdate: { fullName: { type: 'string' }, specialization: { type: 'string' }, qualifications: { type: 'string' }, experience: { type: 'integer' }, consultationFee: { type: 'number' }, hospitalName: { type: 'string' }, location: { type: 'string' }, bio: { type: 'string' }, profilePhoto: { type: 'string' } },
  PatientProfileUpdate: { fullName: { type: 'string' }, dateOfBirth: { type: 'string', format: 'date' }, gender: { type: 'string', enum: ['Female','Male','Non-binary','Prefer not to say','Other'] } },
  ReceptionistProfileUpdate: { fullName: { type: 'string' }, department: { type: 'string' }, shiftTiming: { type: 'string', enum: ['Morning','Afternoon','Night','Rotating'] } },
  AppointmentStatus: { status: { type: 'string', enum: ['confirmed','rejected','completed'] } }, Cancellation: { reason: { type: 'string' } }, Reschedule: { appointmentDate: { type: 'string', format: 'date' }, startTime: { type: 'string' }, endTime: { type: 'string' } },
  MedicalRecordCreate: { patientId: { type: 'string' }, appointmentId: { type: 'string' }, recordType: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, diagnosis: { type: 'string' }, treatmentNotes: { type: 'string' }, attachments: { type: 'array', items: { type: 'string' } } },
  MedicalRecordUpdate: { recordType: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, diagnosis: { type: 'string' }, treatmentNotes: { type: 'string' }, attachments: { type: 'array', items: { type: 'string' } }, isConfidential: { type: 'boolean' } },
  PrescriptionCreate: { patientId: { type: 'string' }, appointmentId: { type: 'string' }, medicalRecordId: { type: 'string' }, medications: { type: 'array', items: { type: 'object', additionalProperties: true } }, diagnosis: { type: 'string' }, notes: { type: 'string' } },
  PrescriptionUpdate: { medications: { type: 'array', items: { type: 'object', additionalProperties: true } }, diagnosis: { type: 'string' }, notes: { type: 'string' }, isActive: { type: 'boolean' } },
};

const definition = {
  openapi: '3.0.3', info: { title: 'DocCare API', version: '1.0.0', description: 'Interactive documentation for the existing DocCare API. Role labels mirror Express route middleware. Login uses the httpOnly session cookie; paste a bearer access token only if the authentication service supplied one. Do not include patient clinical data in examples.' },
  servers: [{ url: '/', description: 'Current DocCare backend host' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'JWT bearer token. The API also accepts the existing httpOnly authentication cookie.' } }, schemas },
  tags: [...new Set(routes.map(route => route[2]))].map(name => ({ name })),
};

const spec = swaggerJSDoc({ definition, apis: [] });
for (const [method, path, tag, summary, role, bodySchema] of routes) {
  spec.paths[path] ??= {};
  const pathParams = [...path.matchAll(/\{([^}]+)\}/g)].map(match => ({ name: match[1], in: 'path', required: true, schema: { type: 'string' }, description: 'Resource identifier.' }));
  const operation = {
    tags: [tag], summary, description: `Access: ${role}. Protected operations require a valid session and the listed role; staff approval middleware also applies where indicated.`,
    operationId: `${method.toLowerCase()}_${path.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    ...(role !== 'Public' ? { security: [{ bearerAuth: [] }] } : {}),
    parameters: [...pathParams, ...(method === 'GET' ? [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 }, description: 'Pagination page when supported.' }, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 }, description: 'Page size when supported.' }] : [])],
    responses: {
      [method === 'POST' && ['/api/auth/signup','/api/auth/signup/verify-otp','/api/appointments','/api/support/contact'].includes(path) ? '201' : method === 'DELETE' ? '204' : '200']: method === 'DELETE' ? { description: 'Resource deleted.' } : { description: 'Request completed.', content: { 'application/json': { schema: { $ref: '#/components/schemas/GenericSuccess' } } } },
      '400': errorResponse, '401': { description: 'Authentication required or session invalid.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      ...(role === 'Public' ? {} : { '403': { description: 'Role, approval, or resource ownership check failed.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } }),
      '404': errorResponse, '409': errorResponse, '500': errorResponse,
    },
  };
  if (method === 'GET' && ['/api/doctors','/api/doctors/{id}/availability','/api/appointments','/api/notifications','/api/admin/doctors','/api/admin/patients','/api/admin/receptionists','/api/admin/appointments'].includes(path)) {
    operation.parameters.push({ name: 'search', in: 'query', schema: { type: 'string' }, description: 'Optional search filter where supported.' });
    operation.parameters.push({ name: 'status', in: 'query', schema: { type: 'string' }, description: 'Optional status filter where supported.' });
  }
  if (bodySchema) operation.requestBody = { required: true, content: { 'application/json': { schema: schemas[bodySchema] || { type: 'object', properties: objectBodySchemas[bodySchema] || {}, additionalProperties: false } } } };
  spec.paths[path][method.toLowerCase()] = operation;
}

export default spec;
