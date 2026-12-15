export type UserRole = 'admin' | 'guru_bk' | 'wali_kelas' | 'kepala_sekolah' | 'siswa';

export type ConsultationStatus =
  | 'diajukan'
  | 'disetujui'
  | 'dijadwalkan_ulang'
  | 'ditolak'
  | 'selesai'
  | 'dibatalkan';

export type CoachingStatus = 'direncanakan' | 'berjalan' | 'evaluasi' | 'selesai';

export type ViolationSeverity = 'ringan' | 'sedang' | 'berat';
export type ViolationVerificationStatus = 'menunggu' | 'terverifikasi' | 'ditolak';
export type ViolationNotificationStatus = 'baru' | 'diverifikasi' | 'selesai';
export type ViolationPeriodType = 'weekly' | 'monthly' | 'semester' | 'academic_year' | 'custom';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  nip_nis: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolSettings {
  id: string;
  school_name: string;
  npsn: string;
  address: string;
  phone: string;
  email: string;
  principal_name: string;
  principal_nip: string;
  logo_url: string;
  login_banner_url: string;
  violation_period_type: ViolationPeriodType;
  violation_period_start: string | null;
  violation_period_end: string | null;
  violation_threshold: number;
  updated_at: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface SchoolClass {
  id: string;
  academic_year_id: string;
  name: string;
  grade_level: string;
  homeroom_teacher_id: string | null;
  created_at: string;
  academic_year?: AcademicYear;
  homeroom_teacher?: Pick<Profile, 'id' | 'full_name' | 'email' | 'nip_nis'> | null;
}

export interface Student {
  id: string;
  user_id: string | null;
  class_id: string;
  nis: string;
  nisn: string;
  full_name: string;
  gender: 'L' | 'P';
  birth_place: string;
  birth_date: string | null;
  address: string;
  phone: string;
  guardian_name: string;
  guardian_phone: string;
  status: 'aktif' | 'lulus' | 'pindah' | 'nonaktif';
  created_at: string;
  updated_at: string;
  class_info?: Pick<SchoolClass, 'id' | 'name' | 'grade_level' | 'homeroom_teacher_id'>;
}

export interface CounselingSession {
  id: string;
  code: string;
  student_id: string;
  counselor_id: string;
  session_date: string;
  service_type:
    | 'Konseling Individu'
    | 'Konseling Kelompok'
    | 'Bimbingan Klasikal'
    | 'Konsultasi Akademik'
    | 'Bimbingan Karir'
    | 'Sosial-Pribadi';
  topic: string;
  confidential_notes: string;
  counseling_result: string;
  accompaniment_plan: string;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name' | 'class_id'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  counselor?: Pick<Profile, 'id' | 'full_name'>;
}

export interface StudentSharedRecord {
  id: string;
  student_id: string;
  counselor_id: string;
  source_type: 'layanan' | 'perkembangan';
  record_date: string;
  title: string;
  shared_summary: string;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  counselor?: Pick<Profile, 'id' | 'full_name'>;
}

export interface ConsultationRequest {
  id: string;
  code: string;
  student_id: string;
  counselor_id: string | null;
  category: 'Akademik' | 'Pribadi' | 'Sosial' | 'Karir' | 'Lainnya';
  reason: string;
  preferred_date: string;
  preferred_time: string;
  scheduled_at: string | null;
  location: string;
  status: ConsultationStatus;
  counselor_response: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name' | 'class_id'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  counselor?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface CoachingRecord {
  id: string;
  code: string;
  student_id: string;
  counselor_id: string;
  coaching_date: string;
  title: string;
  action_taken: string;
  follow_up_plan: string;
  evaluation_date: string | null;
  status: CoachingStatus;
  evaluation_notes: string;
  is_shared_with_student: boolean;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name' | 'class_id'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  counselor?: Pick<Profile, 'id' | 'full_name'>;
}

export interface ViolationCategory {
  id: string;
  name: string;
  severity: ViolationSeverity;
  description: string;
  is_active: boolean;
  created_at: string;
}

export interface Violation {
  id: string;
  code: string;
  student_id: string;
  category_id: string;
  recorded_by: string;
  incident_date: string;
  description: string;
  verification_status: ViolationVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  verification_notes: string;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name' | 'class_id'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  category?: Pick<ViolationCategory, 'id' | 'name' | 'severity'>;
  recorder?: Pick<Profile, 'id' | 'full_name' | 'role'>;
  verifier?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface ViolationNotification {
  id: string;
  student_id: string;
  period_key: string;
  period_start: string;
  period_end: string;
  threshold_reached: number;
  violation_count: number;
  status: ViolationNotificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  follow_up_notes: string;
  coaching_record_id: string | null;
  created_at: string;
  updated_at: string;
  student?: Pick<Student, 'id' | 'nis' | 'full_name' | 'class_id'> & {
    class_info?: Pick<SchoolClass, 'id' | 'name'>;
  };
  verifier?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface SchoolAnnouncement {
  id: string;
  title: string;
  content: string;
  target_role: 'all' | 'siswa' | 'guru';
  is_published: boolean;
  created_by: string | null;
  published_at: string;
  created_at: string;
  author?: Pick<Profile, 'id' | 'full_name'> | null;
}
