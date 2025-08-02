import React, { useState, useEffect } from "react";
import { Plus, Search } from "lucide-react";
import { Recitation, Course, Lesson, Student } from "../../types";
import { apiService } from "../../services/api";
import { Button } from "../UI/Button";
import { Input } from "../UI/Input";
import { Select } from "../UI/Select";
import { Modal } from "../UI/Modal";
import { Table } from "../UI/Table";
import { RecitationForm } from "../Forms/RecitationForm";

interface RecitationResponse {
  course_id: string;
  course_title: string;
  recitations_by_lesson: {
    lesson_id: number;
    lesson_title: string;
    lesson_date: string;
    recitations: {
      student_id: number;
      student_name: string;
      recitation_per_page: number[];
      recitation_evaluation: string;
      current_juz: string;
      current_juz_page: string;
      recitation_notes: string;
      homework: number[];
    }[];
  }[];
}

export const RecitationManagement: React.FC = () => {
  const [recitations, setRecitations] = useState<Recitation[]>([]);
  const [tahfeezCourses, setTahfeezCourses] = useState<Course[]>([]);
  const [courseStudents, setCourseStudents] = useState<Student[]>([]);
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<number | null>(null);
  const [selectedCourseName, setSelectedCourseName] = useState<string>("");
  const [courseRecitations, setCourseRecitations] = useState<RecitationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecitation, setEditingRecitation] = useState<Recitation | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});

  const fetchTahfeezCourses = async () => {
    try {
      const response = await apiService.getAll("courses");
      const allCourses = response.courses || [];
      const tahfeezOnly = allCourses.filter((course: Course) => course.type === "TahfeezCourse");
      setTahfeezCourses(tahfeezOnly);
    } catch (error) {
      console.error("Failed to fetch Tahfeez courses:", error);
    }
  };

  const fetchCourseStudents = async (courseId: number) => {
    try {
      const response = await apiService.getCourseStudents(courseId);
      setCourseStudents(response.students || response.data || []);
    } catch (error) {
      console.error("Failed to fetch course students:", error);
      setCourseStudents([]);
    }
  };

  const fetchCourseLessons = async (courseId: number) => {
    try {
      const response = await apiService.getCourseLessons(courseId);
      setCourseLessons(response.lessons || response.data || []);
    } catch (error) {
      console.error("Failed to fetch course lessons:", error);
      setCourseLessons([]);
    }
  };

  const fetchRecitationsByCourse = async (courseId: number) => {
    setLoading(true);
    try {
      const data: RecitationResponse = await apiService.getRecitationsByCourse(courseId);
      setCourseRecitations(data);

      const flatRecitations: Recitation[] = [];
      data.recitations_by_lesson.forEach(lesson => {
        lesson.recitations.forEach(recitation => {
          flatRecitations.push({
            id: `${lesson.lesson_id}-${recitation.student_id}`,
            student_id: recitation.student_id,
            course_id: parseInt(data.course_id),
            lesson_id: lesson.lesson_id,
            recitation_per_page: recitation.recitation_per_page,
            recitation_evaluation: recitation.recitation_evaluation,
            current_juz: parseInt(recitation.current_juz.replace('Juz ', '')) || 1,
            current_juz_page: parseInt(recitation.current_juz_page) || 1,
            student_name: recitation.student_name,
            lesson_title: lesson.lesson_title,
            lesson_date: lesson.lesson_date,
            recitation_notes: recitation.recitation_notes,
            homework: recitation.homework
          });
        });
      });
      setRecitations(flatRecitations);
    } catch (error) {
      console.error("Failed to fetch recitations by course:", error);
      setRecitations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTahfeezCourses();
  }, []);

  const handleCourseChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const courseId = parseInt(e.target.value);
    if (!courseId) {
      setSelectedCourse(null);
      setSelectedCourseName("");
      setCourseRecitations(null);
      setCourseStudents([]);
      setCourseLessons([]);
      setRecitations([]);
      return;
    }

    setSelectedCourse(courseId);
    
    // Find and set course name
    const selectedCourseData = tahfeezCourses.find(course => course.id === courseId);
    setSelectedCourseName(selectedCourseData?.title || "");
    
    // Fetch course-specific data
    await Promise.all([
      fetchRecitationsByCourse(courseId),
      fetchCourseStudents(courseId),
      fetchCourseLessons(courseId)
    ]);
  };

  const handleSave = async (recitationData: any) => {
    try {
      setValidationErrors({});
      
      if (editingRecitation?.id) {
        // Update existing recitation
        await apiService.update("recitation", editingRecitation.id, recitationData);
      } else {
        // Create new recitation(s)
        if (!selectedCourse || !recitationData.lesson_id) {
          throw new Error("Course and lesson must be selected");
        }

        // Transform data for backend
        const requestData = {
          recitations: recitationData.students.map((studentId: number) => ({
            student_id: studentId,
            recitation_per_page: recitationData.recitation_per_page || [],
            recitation_evaluation: recitationData.recitation_evaluation || null,
            current_juz: recitationData.current_juz ? `Juz ${recitationData.current_juz}` : null,
            current_juz_page: recitationData.current_juz_page?.toString() || null,
            recitation_notes: recitationData.recitation_notes || null,
            homework: recitationData.homework || []
          }))
        };

        await apiService.createRecitation(selectedCourse, recitationData.lesson_id, requestData);
      }

      if (selectedCourse) {
        await fetchRecitationsByCourse(selectedCourse);
      }

      setIsModalOpen(false);
      setEditingRecitation(null);
    } catch (error: any) {
      console.error("Failed to save recitation:", error);
      if (error.response?.status === 422) {
        setValidationErrors(error.response.data.errors);
      }
    }
  };

  const handleDelete = async (recitation: Recitation) => {
    if (window.confirm("Are you sure you want to delete this recitation record?")) {
      try {
        await apiService.delete("recitation", recitation.id!);
        if (selectedCourse) {
          await fetchRecitationsByCourse(selectedCourse);
        }
      } catch (error) {
        console.error("Failed to delete recitation:", error);
      }
    }
  };

  const filteredRecitations = recitations.filter((record) =>
    record.student_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    record.lesson_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    record.recitation_evaluation?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const courseOptions = tahfeezCourses.map(course => ({
    value: course.id!,
    label: course.title
  }));

  const columns = [
    { 
      key: "student_name", 
      label: "Student Name",
      render: (value: string) => (
        <span className="font-medium text-gray-900">{value || "N/A"}</span>
      )
    },
    { 
      key: "lesson_title", 
      label: "Lesson",
      render: (value: string, row: Recitation) => (
        <div>
          <div className="font-medium">{value || "N/A"}</div>
          <div className="text-sm text-gray-500">{row.lesson_date}</div>
        </div>
      )
    },
    { 
      key: "current_juz", 
      label: "Current Juz",
      render: (value: number, row: Recitation) => (
        <span className="text-sm">
          Juz {value}, Page {row.current_juz_page}
        </span>
      )
    },
    {
      key: "recitation_evaluation",
      label: "Evaluation",
      render: (value: string) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            value === "Excellent"
              ? "bg-green-100 text-green-800"
              : value === "Good"
              ? "bg-blue-100 text-blue-800"
              : value === "Fair"
              ? "bg-yellow-100 text-yellow-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {value}
        </span>
      ),
    },
    {
      key: "recitation_per_page",
      label: "Pages Recited",
      render: (value: number[]) => (
        <span className="px-2 py-1 bg-indigo-100 text-indigo-800 rounded text-xs">
          {value?.length || 0} pages
        </span>
      ),
    },
    {
      key: "homework",
      label: "Homework",
      render: (value: number[]) => (
        <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs">
          {value?.length || 0} assignments
        </span>
      ),
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <Select
            label="Select Tahfeez Course"
            value={selectedCourse || ""}
            onChange={handleCourseChange}
            options={courseOptions}
          />
          
          {selectedCourse && (
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                size={20}
              />
              <Input
                placeholder="Search recitations..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 w-64"
              />
            </div>
          )}
        </div>
        <Button 
          onClick={() => setIsModalOpen(true)}
          disabled={!selectedCourse}
        >
          <Plus size={16} className="mr-2" />
          Add Recitation
        </Button>
      </div>

      {/* Course Info Display */}
      {selectedCourse && selectedCourseName && (
        <div className="bg-gradient-to-r from-green-50 to-blue-50 rounded-lg p-4 border border-green-200">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">
            Selected Course: {selectedCourseName}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="font-medium text-gray-600">Students Enrolled:</span>
              <p className="text-gray-800">{courseStudents.length}</p>
            </div>
            <div>
              <span className="font-medium text-gray-600">Available Lessons:</span>
              <p className="text-gray-800">{courseLessons.length}</p>
            </div>
            <div>
              <span className="font-medium text-gray-600">Recitation Records:</span>
              <p className="text-gray-800">{filteredRecitations.length}</p>
            </div>
          </div>
        </div>
      )}

      {/* Show message when no course is selected */}
      {!selectedCourse && (
        <div className="text-center py-12">
          <div className="mx-auto h-12 w-12 text-gray-400 mb-4">
            📚
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Select a Tahfeez Course
          </h3>
          <p className="text-gray-500">
            Choose a Tahfeez course from the dropdown above to view and manage recitation records.
          </p>
        </div>
      )}

      {/* Table - only show when course is selected */}
      {selectedCourse && (
        <div className="overflow-x-auto">
          <Table
            data={filteredRecitations}
            columns={columns}
            loading={loading}
            onEdit={(recitation) => {
              setEditingRecitation(recitation);
              setIsModalOpen(true);
            }}
            onDelete={handleDelete}
          />
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingRecitation(null);
          setValidationErrors({});
        }}
        title={editingRecitation ? "Edit Recitation" : "Add Recitation"}
        size="xl"
      >
        <RecitationForm
          recitation={editingRecitation}
          courseStudents={courseStudents}
          courseLessons={courseLessons}
          selectedCourse={selectedCourse}
          selectedCourseName={selectedCourseName}
          onSave={handleSave}
          onCancel={() => {
            setIsModalOpen(false);
            setEditingRecitation(null);
            setValidationErrors({});
          }}
          validationErrors={validationErrors}
        />
      </Modal>
    </div>
  );
};